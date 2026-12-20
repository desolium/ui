declare module 'virtual:iris-pages' {
  const pages: Record<string, import('./catalog').Page>
  export default pages
}
declare module 'virtual:iris-cards' {
  const cards: Record<import('./catalog').Entry['slug'], string>
  export default cards
}

declare module '*.md?example.tsx' {
  export const Example: import('react').ComponentType
}
