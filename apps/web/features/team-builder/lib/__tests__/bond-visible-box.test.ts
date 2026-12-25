// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { visibleBox } from "../bond-visible-box";

/**
 * Pin an element's layout, which jsdom does not compute.
 * @param element - Element to place
 * @param top - Top edge
 * @param height - Height, 0 for an element that is not displayed
 */
function place(element: Element, top: number, height: number) {
  element.getBoundingClientRect = () =>
    new DOMRect(0, top, height === 0 ? 0 : 100, height);
}

/**
 * A card inside a scrolling list 100px tall.
 * @param top - Where the card sits
 * @returns The card
 */
function cardInList(top: number): HTMLElement {
  document.body.innerHTML = `<div style="overflow-y: auto; overflow-x: hidden"><div></div></div>`;
  const list = document.body.firstElementChild!;
  const card = list.firstElementChild as HTMLElement;
  place(list, 0, 100);
  place(card, top, 40);
  return card;
}

afterEach(() => {
  document.body.innerHTML = "";
  document.elementFromPoint = undefined as never;
});

describe("visibleBox", () => {
  it("thẻ nằm trong khung cuộn thì thấy được", () => {
    expect(visibleBox(cardInList(20))?.top).toBe(20);
  });

  it("thẻ cuộn khuất quá nửa thì coi như không thấy", () => {
    expect(visibleBox(cardInList(85))).toBeNull();
    expect(visibleBox(cardInList(150))).toBeNull();
  });

  it("thẻ không được hiển thị (đội đang ẩn, hàng đang gập) thì không thấy", () => {
    const card = cardInList(20);
    place(card, 0, 0);

    expect(visibleBox(card)).toBeNull();
  });

  it("thẻ bị thanh lưu dính đáy màn hình che thì không thấy", () => {
    const card = cardInList(20);
    const bar = document.body.appendChild(document.createElement("div"));
    bar.className = "sticky";
    document.elementFromPoint = () => bar;

    expect(visibleBox(card)).toBeNull();
  });
});
