import { useCallback } from 'react'

/** Shows a private photo, and lets go of it as soon as it leaves the screen. */
export default function BlobImage({ blob, ...rest }) {
  const show = useCallback((image) => {
    if (!image) return undefined
    const url = URL.createObjectURL(blob)
    image.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <img ref={show} {...rest} />
}
