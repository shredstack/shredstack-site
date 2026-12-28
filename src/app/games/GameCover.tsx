"use client";

import { useState } from "react";
import Image from "next/image";

const BOX = "aspect-[1200/630] w-full bg-surface-800";

/**
 * A game's cover picture. It's decoration (the title sits right under it), so its alt text is empty, and
 * if it fails to load the card shows a plain box instead of a broken image (docs/games.md).
 */
export function GameCover({ src, sizes }: { src: string; sizes: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div aria-hidden="true" className={`${BOX} flex items-center justify-center text-4xl`}>
        🎮
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt=""
      width={1200}
      height={630}
      sizes={sizes}
      onError={() => setFailed(true)}
      className={`${BOX} object-cover`}
    />
  );
}
