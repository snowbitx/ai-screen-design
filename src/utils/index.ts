export function debounce(fn, ms) {
  let timer
  return function (this, ...args) {
    clearTimeout(timer)
    timer = setTimeout(() => {
      fn.apply(this, args)
    }, ms)
  }
}

export function getValue(target, key) {
  // key 'props.content'
  if (!key) return target
  const keys = key.split('.')
  while (keys.length) {
    if (target == null) return undefined
    target = target[keys.shift()]
  }
  return target
}
// setValue(obj,'props.content')
export function setValue(target, key, value) {
  // key 'props.content' 找到 obj.xxx.props.content的 最后一级props.content即可。
  const keys = key.split('.')
  if (keys.some((part) => ['__proto__', 'prototype', 'constructor'].includes(part))) return
  const lastKey = keys.pop()
  for (const part of keys) {
    if (target[part] == null) target[part] = {}
    target = target[part]
  }
  target[lastKey] = value
}

export function deepClone<T>(value: T): T {
  if (typeof value !== 'object' || value === null) return value
  return JSON.parse(JSON.stringify(value))
}
