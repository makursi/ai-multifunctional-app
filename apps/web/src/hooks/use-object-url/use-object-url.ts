import { useEffect, useMemo } from "react";

/**
 * A `blob:` URL for some binary data, revoked when the data changes or the component goes
 * away — derived during render, because an effect that calls `setUrl` is refused by the
 * lint rule and would cost a frame with an empty `href`. The trade is that rendering is
 * not pure: a discarded render leaves a URL behind, which is a development-only cost.
 *
 * The data is expected to be immutable for the life of the element, which is what makes
 * "create once, revoke once" true in practice.
 */
export function useObjectUrl(data: BlobPart, type: string): string {
  const url = useMemo(() => URL.createObjectURL(new Blob([data], { type })), [data, type]);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  return url;
}
