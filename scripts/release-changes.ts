// Keep key order because it can affect conditional exports.
function publishedFields({
  devDependencies,
  ...fields
}: Record<string, unknown>) {
  return JSON.stringify(fields)
}

export function hasReleaseChanges(
  previousManifest: string,
  current: Record<string, unknown>
) {
  const previous = JSON.parse(previousManifest)
  return publishedFields(previous) !== publishedFields(current)
}
