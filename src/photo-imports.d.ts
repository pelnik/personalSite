// Not named photo.d.ts: TypeScript drops a .d.ts whose base name matches a .ts
// file it's already compiling.
declare module '*?photo' {
  const photo: import('./components/Utilities/photo').Photo;
  export default photo;
}
