type FillerRange = number | [number, number];

const FILLER_MAP: Record<number, FillerRange[]> = {
  // Naruto (20)
  20: [
    26, 97, [101, 106], [136, 219]
  ],
  // Naruto Shippuden (1735)
  1735: [
    [57, 71], [90, 112], [144, 151], [170, 171], [176, 196], [223, 242],
    [257, 260], 271, [279, 281], [284, 295], [303, 320], [347, 361],
    [376, 377], [388, 390], [394, 413], [416, 417], [422, 423], [427, 450],
    [464, 469], [480, 483]
  ],
  // One Piece (21)
  21: [
    [54, 60], [98, 99], 102, [131, 143], [196, 206], [220, 226],
    [279, 283], [291, 292], 303, [317, 319], [326, 336], [382, 384],
    [406, 407], [426, 429], [457, 458], 492, 542, [575, 578], 590,
    [626, 628], [747, 750], [780, 782], [895, 896], 907, [1029, 1030]
  ],
  // Bleach (269)
  269: [
    33, 50, [64, 108], [128, 137], [147, 149], [168, 189], [204, 205],
    [213, 214], [227, 265], 266, 287, [298, 299], [303, 305], [311, 341], 355
  ],
  // Boruto: Naruto Next Generations (97938)
  97938: [
    [16, 17], [40, 41], [48, 50], [67, 92], [96, 97], [104, 105],
    [112, 119], [138, 140], [152, 156], [231, 255], [259, 281]
  ],
  // Dragon Ball Z (813)
  813: [
    [9, 16], [39, 44], [100, 101], [108, 117], 124, 125, 170, 171, 174,
    [195, 199], [202, 204], 274, 288
  ],
  // Fairy Tail (6702)
  6702: [
    9, 19, 50, [69, 75], [125, 150], [202, 226]
  ],
  // Black Clover (97940)
  97940: [
    29, 66, 68, 82, [123, 125], [131, 157]
  ],
  // Gintama (918)
  918: [
    [1, 2], 50, 57, 75, 106, 114, 120, 124, 135, 137, [155, 156], 164,
    166, 171, 173, 174, 176, 185
  ],
  // Detective Conan (235) - major anime-original early blocks
  235: [
    6, 14, 17, 19, 21, [24, 26], [29, 30], 33, 36, 37, 41, [44, 45], 47, 51,
    [53, 56], 59, [61, 62], [64, 67], 71, [73, 74], [79, 80], 83, [87, 90],
    [92, 95], 97, [106, 111], [119, 120], [123, 127], 135, 140, [148, 152],
    [158, 161], 165, 169, 175, [179, 187], [196, 198], [201, 204], [207, 211]
  ]
};

function matchesRange(ep: number, ranges: FillerRange[]): boolean {
  for (const r of ranges) {
    if (typeof r === 'number') {
      if (r === ep) return true;
    } else if (ep >= r[0] && ep <= r[1]) {
      return true;
    }
  }
  return false;
}

export function hasFillerGuide(animeId: number): boolean {
  return Boolean(FILLER_MAP[animeId]?.length);
}

export function isFillerEpisode(animeId: number, ep: number): boolean {
  const ranges = FILLER_MAP[animeId];
  if (!ranges) return false;
  return matchesRange(ep, ranges);
}

export function countCanonEpisodes(animeId: number, total: number): number {
  const ranges = FILLER_MAP[animeId];
  if (!ranges || total <= 0) return total;
  let fillers = 0;
  for (let ep = 1; ep <= total; ep++) {
    if (matchesRange(ep, ranges)) fillers++;
  }
  return Math.max(0, total - fillers);
}
