function pathParts(path: string): string[] {
  return path
    .normalize("NFC")
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== ".");
}

export function findReloadArticleCandidates(files: File[], previousPath: string): File[] {
  const previous = pathParts(previousPath);
  const candidates = files.filter((file) => file.name.normalize("NFC") === previous[previous.length - 1]);
  const exact = candidates.filter((file) => pathParts(file.webkitRelativePath).join("/") === previous.join("/"));
  if (exact.length) return exact;

  const scores = candidates.map((file) => {
    const parts = pathParts(file.webkitRelativePath || file.name);
    let score = 0;
    while (
      score < parts.length &&
      score < previous.length &&
      parts[parts.length - 1 - score] === previous[previous.length - 1 - score]
    )
      score++;
    return { file, score };
  });
  const best = Math.max(0, ...scores.map(({ score }) => score));
  return scores.filter(({ score }) => score === best).map(({ file }) => file);
}
