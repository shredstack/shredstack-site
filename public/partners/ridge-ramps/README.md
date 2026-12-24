# RIDGE Ramps images and video

Pictures and the clip for the RIDGE Ramps partner page. They're listed in
`src/data/partners.ts`. The rules for our own media (metadata, who can be shown,
silent clips) are in `docs/partners.md` under "Our own photos and videos".

## Current files

All are our own (no credit line needed). Every file was re-encoded with no
metadata, so none of them carry our location.

| File | Used as | `partners.ts` field | Made from |
|---|---|---|---|
| `hero.jpg` | Brand page hero, partner cards, Open Graph image | `heroImage` | Photo of the owner and his kids on the finished ramp |
| `gallery-1.jpg` | Photo on `/partners/ridge-ramps` | `gallery` | Our basement panorama, cropped to the ramp corner (4:3) |
| `scooter-runs.mp4` | Clip on `/partners/ridge-ramps` | `videos` | Our phone video, trimmed (see below) |
| `scooter-runs-poster.jpg` | The clip's still before it plays | `videos[].poster` | First frame of `scooter-runs.mp4` |

The original phone files stay in `claude_instructions/` (gitignored), because they
still have location data, and the original video shows another child.

## How the clip was made

The original video shows another child in its first ~3.7 seconds and its last
~2 seconds. The clip keeps only 3.75s to 13.7s, where that child never appears,
and drops the audio and all metadata:

    ffmpeg -ss 3.75 -to 13.7 -i original.MOV -map 0:v:0 -an -sn -dn \
      -map_metadata -1 -map_chapters -1 -vf "scale=720:-2,fps=30" \
      -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 26 -preset slow \
      -movflags +faststart scooter-runs.mp4

Photos used `ffmpeg -i in.jpg -map_metadata -1 -q:v 3 out.jpg` (the panorama first
went through `sips` so its rotation was applied, then was cropped).

If you re-cut the clip, check every frame of the result, not just the edit points.

## Adding more

- **Our own photos/clips:** follow the rules above, add `gallery-2.jpg` and so on,
  and list them in `partners.ts`.
- **RIDGE Ramps' photos** are their copyrighted work. Only add them with their
  permission, credit them with `credit: "Photo: RIDGE Ramps"`, and use local files.
  Don't download from or hotlink ridgeramps.com.
