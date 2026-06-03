export function workspaceTitleUpdateValue(
  currentTitle: string,
  draftTitle: string,
) {
  const nextTitle = draftTitle.trim();
  if (!nextTitle || nextTitle === currentTitle) {
    return null;
  }

  return nextTitle;
}
