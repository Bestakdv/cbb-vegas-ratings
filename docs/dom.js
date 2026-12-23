export const $ = (id) => document.getElementById(id);

// Keep text content separate from DOM properties and HTML attributes.
export function el(tag, props = {}, children = []) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null) continue;
    if (key === 'text') {
      element.textContent = value;
    } else if (key === 'attrs') {
      for (const [name, attribute] of Object.entries(value)) {
        element.setAttribute(name, attribute);
      }
    } else {
      element[key] = value;
    }
  }
  for (const child of children) {
    if (child != null) element.append(child);
  }
  return element;
}
