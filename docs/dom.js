export const $ = (id) => document.getElementById(id);

// el('td', {className: 'num', text: '1.0'}, [children])
export function el(tag, props = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'text') n.textContent = v;
    else if (k === 'attrs') for (const [a, av] of Object.entries(v)) n.setAttribute(a, av);
    else n[k] = v;
  }
  for (const c of kids) if (c != null) n.append(c);
  return n;
}
