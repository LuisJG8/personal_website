import { getImage } from 'astro:assets'
import type { ImageMetadata } from 'astro'

// Keep the original public URL on the img and let the browser select a smaller
// build-time rendition when it suits the layout and screen density.
export async function responsiveImage(src: ImageMetadata, widths: number[], sizes: string) {
  const { srcSet } = await getImage({ src, widths, format: 'webp', quality: 90 })
  return { srcset: srcSet.attribute, sizes }
}
