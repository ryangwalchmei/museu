// Optional client hints supplement the request's User-Agent. Login must still work
// when unsupported, denied or slow; these values are only descriptive metadata.
export default async function loginDevice() {
  const ua = (
    navigator as unknown as {
      userAgentData?: {
        mobile?: boolean;
        getHighEntropyValues?: (
          hints: string[],
        ) => Promise<Record<string, unknown>>;
      };
    }
  ).userAgentData;
  const base = {
    mobile: ua?.mobile,
    ipad: navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1,
  };
  if (!ua?.getHighEntropyValues) return base;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const values = await Promise.race([
      ua.getHighEntropyValues(["model", "platformVersion"]),
      new Promise<Record<string, unknown>>((resolve) => {
        timer = setTimeout(() => resolve({}), 300);
      }),
    ]);
    return {
      ...base,
      model: values.model,
      platform_version: values.platformVersion,
    };
  } catch {
    return base;
  } finally {
    clearTimeout(timer);
  }
}
