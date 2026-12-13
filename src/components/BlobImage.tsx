import { useEffect, useState } from 'react';

/** Et billede fra en Blob – URL'en frigives igen, når billedet forsvinder */
export function BlobImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? <img src={url} alt={alt} className={className} /> : <span className={className} aria-label={alt} role="img" />;
}
