export function validNewPassword(value) {
  let bytes = 0
  for (const character of value) {
    const point = character.codePointAt(0)
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4
  }
  return Array.from(value).length >= 10 && bytes <= 72
}
