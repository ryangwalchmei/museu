import type { Fields, Files } from "formidable";
import formidable, { multipart } from "formidable";
import { ValidationError } from "infra/errors";
import type { IncomingMessage } from "node:http";

async function parse(
  request: IncomingMessage,
  options: formidable.Options = {},
) {
  const form = formidable({
    enabledPlugins: [multipart],
    maxFiles: 1,
    maxFileSize: 50 * 1024 * 1024,
    maxTotalFileSize: 50 * 1024 * 1024,
    maxFields: 20,
    maxFieldsSize: 64 * 1024,
    allowEmptyFiles: false,
    minFileSize: 1,
    ...options,
  });

  try {
    const [fields, files] = await form.parse(request);

    return { fields, files };
  } catch (error) {
    const status = (error as { httpCode?: number } | null)?.httpCode;

    if (typeof status === "number" && status >= 400 && status < 500) {
      throw new ValidationError({
        message: "Upload inválido.",
        action: "Verifique o arquivo e os dados enviados.",
        cause: error,
      });
    }

    throw error;
  }
}

function normalizeFields(fields: Fields) {
  const result: Record<string, string | null> = {};

  for (const [name, values] of Object.entries(fields)) {
    if (values === undefined) {
      continue;
    }

    if (values.length !== 1) {
      throw new ValidationError({
        message: `O campo ${name} deve ser enviado uma única vez.`,
      });
    }

    result[name] = values[0] === "" ? null : values[0];
  }

  return result;
}

function getSingleFile(files: Files, field = "file") {
  if (Object.keys(files).length !== 1 || files[field]?.length !== 1) {
    throw new ValidationError({
      message: `Envie um único arquivo no campo ${field}.`,
    });
  }

  return files[field]![0];
}

async function parseJson(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > 64 * 1024) {
      throw new ValidationError({
        message: "Dados do documento excedem o limite de 64 KB.",
      });
    }
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ValidationError({
      message: "JSON inválido.",
      action: "Envie um objeto JSON válido.",
    });
  }
}

const upload = {
  parseJson,
  parse,
  normalizeFields,
  getSingleFile,
};

export default upload;
