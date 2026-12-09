import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  type PutObjectCommandInput,
  type _Object as StorageObject,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ServiceError, ValidationError } from "./errors";

type UploadInput = Omit<PutObjectCommandInput, "Bucket">;

type TempUploadInput = Pick<PutObjectCommandInput, "Key" | "ContentType">;

let client: S3Client | undefined;

function getClient() {
  if (!client) {
    client = new S3Client({
      endpoint: process.env.STORAGE_ENDPOINT,
      region: process.env.STORAGE_REGION,
      forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE === "true",
      credentials: {
        accessKeyId: process.env.STORAGE_ACCESS_KEY_ID!,
        secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY!,
      },
    });
  }

  return client;
}

async function upload(props: UploadInput) {
  if (!props) {
    throw new ValidationError({
      message: "Propriedades do arquivo não informadas.",
    });
  }

  if (!props.Key) {
    throw new ValidationError({
      message: "Chave do arquivo não informada.",
    });
  }

  if (props.Body == null) {
    throw new ValidationError({
      message: "Conteúdo do arquivo não informado.",
    });
  }

  try {
    return await getClient().send(
      new PutObjectCommand({
        ...props,
        Bucket: process.env.STORAGE_BUCKET,
      }),
    );
  } catch (error) {
    throw new ServiceError({
      message: "Erro no upload do arquivo para o Serviço de Armazenamento.",
      cause: error,
    });
  }
}

async function download(key: string) {
  if (!key) {
    throw new ValidationError({
      message: "Chave do arquivo não informada.",
    });
  }

  try {
    const response = await getClient().send(
      new GetObjectCommand({
        Bucket: process.env.STORAGE_BUCKET,
        Key: key,
      }),
    );

    if (!response.Body) {
      throw new Error("Conteúdo do arquivo não retornado.");
    }

    return await response.Body.transformToByteArray();
  } catch (error) {
    throw new ServiceError({
      message: "Erro no download do arquivo do Serviço de Armazenamento.",
      cause: error,
    });
  }
}

async function deleteObject(key: string) {
  if (!key) {
    throw new ValidationError({
      message: "Chave do arquivo não informada.",
    });
  }

  try {
    return await getClient().send(
      new DeleteObjectCommand({
        Bucket: process.env.STORAGE_BUCKET,
        Key: key,
      }),
    );
  } catch (error) {
    throw new ServiceError({
      message: "Erro ao excluir o arquivo do Serviço de Armazenamento.",
      cause: error,
    });
  }
}

async function listObjects(prefix: string = "") {
  try {
    const objects: StorageObject[] = [];
    let continuationToken: string | undefined;

    do {
      const response = await getClient().send(
        new ListObjectsV2Command({
          Bucket: process.env.STORAGE_BUCKET,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );

      objects.push(...(response.Contents ?? []));

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    return objects;
  } catch (error) {
    throw new ServiceError({
      message: "Erro ao listar os arquivos do Serviço de Armazenamento.",
      cause: error,
    });
  }
}

async function getInfoFile(key: string) {
  if (!key) {
    throw new ValidationError({
      message: "Chave do arquivo não informada.",
    });
  }

  try {
    return await getClient().send(
      new HeadObjectCommand({
        Bucket: process.env.STORAGE_BUCKET,
        Key: key,
      }),
    );
  } catch (error) {
    throw new ServiceError({
      message:
        "Erro ao obter informações do arquivo do Serviço de Armazenamento.",
      cause: error,
    });
  }
}

async function exists(key: string) {
  if (!key) {
    throw new ValidationError({
      message: "Chave do arquivo não informada.",
    });
  }

  try {
    await getClient().send(
      new HeadObjectCommand({
        Bucket: process.env.STORAGE_BUCKET,
        Key: key,
      }),
    );

    return true;
  } catch (error) {
    const storageError = error as {
      $metadata?: {
        httpStatusCode?: number;
      };
    };

    if (storageError?.$metadata?.httpStatusCode === 404) {
      return false;
    }

    throw new ServiceError({
      message:
        "Erro ao verificar a existência do arquivo no Serviço de Armazenamento.",
      cause: error,
    });
  }
}

function normalizeExpiration(value: unknown = 3600) {
  if (typeof value === "string" && /^\d+$/.test(value)) {
    value = Number(value);
  }

  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 604800
  ) {
    throw new ValidationError({
      message: "Tempo de expiração inválido.",
      action: "Informe um tempo entre 1 e 604800 segundos.",
    });
  }

  return value;
}

async function getTempUrlDownload(
  key: string,
  expiresIn: number = 3600,
  downloadFilename?: string,
) {
  if (!key) {
    throw new ValidationError({
      message: "Chave do arquivo não informada.",
    });
  }

  const expiration = normalizeExpiration(expiresIn);

  try {
    const command = new GetObjectCommand({
      Bucket: process.env.STORAGE_BUCKET,
      Key: key,
      ...(downloadFilename !== undefined && {
        ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(downloadFilename).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      }),
    });

    return await getSignedUrl(getClient(), command, {
      expiresIn: expiration,
    });
  } catch (error) {
    throw new ServiceError({
      message:
        "Erro ao gerar URL temporária para download do arquivo do Serviço de Armazenamento.",
      cause: error,
    });
  }
}

async function getTempUrlUpload(
  props: TempUploadInput,
  expiresIn: number = 3600,
) {
  if (!props?.Key) {
    throw new ValidationError({
      message: "Chave do arquivo não informada.",
    });
  }

  const expiration = normalizeExpiration(expiresIn);

  try {
    const command = new PutObjectCommand({
      ...props,
      Bucket: process.env.STORAGE_BUCKET,
    });

    return await getSignedUrl(getClient(), command, {
      expiresIn: expiration,
    });
  } catch (error) {
    throw new ServiceError({
      message:
        "Erro ao gerar URL temporária para upload do arquivo do Serviço de Armazenamento.",
      cause: error,
    });
  }
}

async function verify() {
  await getClient().send(
    new HeadBucketCommand({ Bucket: process.env.STORAGE_BUCKET }),
    { abortSignal: AbortSignal.timeout(4000) },
  );
}

const storage = {
  verify,
  upload,
  download,
  delete: deleteObject,
  listObjects,
  getInfoFile,
  exists,
  getTempUrlDownload,
  getTempUrlUpload,
  normalizeExpiration,
};

export default storage;
