import type { EmbeddedViewRef, Renderer2 } from '@angular/core';

/**
 * Gets the closest ancestor of an element that matches a selector.
 *
 * @deprecated Use `element.closest()`, which also matches the element itself. This will be removed in the
 * next major version
 */
export function getClosestMatchingAncestor(element: HTMLElement, selector: string) {
  return element.parentElement?.closest<HTMLElement>(selector) ?? null;
}


/**
 * Create a copy of the HTML Element
 */
export function cloneElement(element: HTMLElement, renderer?: Renderer2) {

  const clone = element.cloneNode(true) as HTMLElement;
  if (renderer) {
    renderer.removeAttribute(clone, 'id');
  } else {
    clone.removeAttribute('id');
  }
  return clone;
}

/**
 * Gets the root HTML element of an embedded view.
 * If the root is not an HTML element it gets wrapped in one.
 */
export function getRootNode(viewRef: EmbeddedViewRef<any>, _document: Document, renderer?: Renderer2): HTMLElement {
  const rootNodes: Node[] = viewRef.rootNodes;

  if (rootNodes.length === 1 && rootNodes[0].nodeType === _document.ELEMENT_NODE) {
    return rootNodes[0] as HTMLElement;
  }

  // not renderer.createElement: it can stamp the component's style scoping attribute on the wrapper
  const wrapper = _document.createElement('div');
  rootNodes.forEach(node => renderer ? renderer.appendChild(wrapper, node) : wrapper.appendChild(node));
  return wrapper;
}
