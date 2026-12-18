/** What `getOrCreate` needs from a Map or a WeakMap. */
interface KeyedStore<K, V> {
  has(key: K): boolean;
  get(key: K): V | undefined;
  set(key: K, value: V): unknown;
}

/** The value stored for `key`, made by `make` and stored first when there is none. */
export function getOrCreate<K, V>(
  map: KeyedStore<K, V>,
  key: K,
  make: () => V,
): V {
  if (map.has(key)) return map.get(key) as V;
  const value = make();
  map.set(key, value);
  return value;
}
