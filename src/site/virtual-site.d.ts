declare module 'virtual:iris-summaries' {
  const summaries: Record<import('../catalog').Entry['slug'], string>
  export default summaries
}

declare module 'virtual:iris-page-loaders' {
  const pageLoaders: Record<string, () => Promise<{ default: import('../catalog').Page }>>
  export default pageLoaders
}
