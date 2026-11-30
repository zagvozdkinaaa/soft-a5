import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App, { ErrorBoundary } from "./App";
import { createExpense, type ExpenseInput } from "./domain/expenses";
import { STORAGE_KEY } from "./storage/expenseStorage";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const existingInput: ExpenseInput = {
  title: "Existing expense",
  amount: 8,
  category: "Food",
  date: "2026-11-23"
};

let container: HTMLDivElement;
let root: Root;

async function render(element: ReactNode = createElement(App)) {
  await act(async () => {
    root.render(element);
  });
}

async function changeValue(selector: string, value: string) {
  const field = container.querySelector(selector);
  if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) {
    throw new Error(`Could not find input: ${selector}`);
  }

  await act(async () => {
    const prototype =
      field instanceof HTMLInputElement
        ? HTMLInputElement.prototype
        : HTMLSelectElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    setter?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function submitForm() {
  await act(async () => {
    container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
  });
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([createExpense(existingInput, "existing-expense")])
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("expense form validation", () => {
  it("accepts the minimum positive amount and resets after success", async () => {
    await render();
    await changeValue('[aria-label="Title"]', "Coffee");
    await changeValue('[aria-label="Amount"]', "0.01");
    await submitForm();

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelectorAll(".expense")).toHaveLength(2);
    expect(container.textContent).toContain("Coffee");
    expect(container.textContent).toContain("$0.01");
    expect(
      (container.querySelector('[aria-label="Title"]') as HTMLInputElement).value
    ).toBe("");
    expect(
      (container.querySelector('[aria-label="Amount"]') as HTMLInputElement).value
    ).toBe("");
  });

  it.each([
    { name: "blank title", title: "", amount: "12.50" },
    { name: "whitespace title", title: "   ", amount: "12.50" },
    { name: "zero amount", title: "Lunch", amount: "0" },
    { name: "negative amount", title: "Lunch", amount: "-1" }
  ])("shows validation feedback for a $name without losing form state", async ({
    title,
    amount
  }) => {
    await render();
    await changeValue('[aria-label="Title"]', title);
    await changeValue('[aria-label="Amount"]', amount);
    await submitForm();

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "Enter a title, positive amount, category, and valid date."
    );
    expect(container.querySelectorAll(".expense")).toHaveLength(1);
    expect(
      (container.querySelector('[aria-label="Title"]') as HTMLInputElement).value
    ).toBe(title);
    expect(
      (container.querySelector('[aria-label="Amount"]') as HTMLInputElement).value
    ).toBe(amount);
  });

  it("shows a fallback when an unexpected render error occurs", async () => {
    function BrokenChild(): ReactNode {
      throw new Error("Unexpected render failure");
    }

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    await render(
      createElement(ErrorBoundary, null, createElement(BrokenChild))
    );

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "Something went wrong. Please reload the application."
    );
    consoleError.mockRestore();
  });
});
