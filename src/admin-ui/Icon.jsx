import { ICON_PATHS } from './iconPaths.js'

/** Decorative: the control or text next to it carries the meaning. */
export default function Icon({ name }) {
  return <svg className="adm-i" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON_PATHS[name]} /></svg>
}
