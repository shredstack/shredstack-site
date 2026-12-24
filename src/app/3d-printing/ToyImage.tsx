"use client";

import { useState } from "react";
import Image from "next/image";

const BOX = "aspect-[4/3] w-full bg-surface-800";

/**
 * A toy's finished.jpg. The picture loads separately from toy.yml, so if it's missing or GitHub
 * fails to serve it, the card shows a plain placeholder instead of a broken image (docs/3d-printing.md).
 */
export function ToyImage({ src, alt, sizes }: { src: string; alt: string; sizes: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div role="img" aria-label={`Picture didn't load: ${alt}`} className={`${BOX} flex items-center justify-center text-sm text-surface-400`}>
        <span aria-hidden="true">Picture didn&apos;t load</span>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={1200}
      height={900}
      sizes={sizes}
      onError={() => setFailed(true)}
      className={`${BOX} object-cover`}
    />
  );
}
