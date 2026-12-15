import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ProductShowcase } from "@/features/marketing/product-showcase";

it("switches between sample budgets and transactions without recording or requesting financial data", () => {
  const fetcher = vi.spyOn(globalThis, "fetch");
  render(<ProductShowcase />);
  const navigation = screen.getByRole("navigation", { name: "Sample dashboard sections" });
  fireEvent.click(within(navigation).getByRole("button", { name: "Budgets" }));
  expect(screen.getByRole("heading", { name: "Category budgets" })).toBeVisible();
  expect(screen.getByText("₱916.00 left in this category")).toBeVisible();
  fireEvent.click(within(navigation).getByRole("button", { name: "Transactions" }));
  expect(screen.getByText("Monthly allowance")).toBeVisible();
  expect(screen.getByText("+₱15,000.00")).toBeVisible();
  expect(fetcher).not.toHaveBeenCalled();
  fetcher.mockRestore();
});

it("hides sample amounts across sections and restores them on request", () => {
  render(<ProductShowcase />);
  fireEvent.click(screen.getByRole("button", { name: "Hide sample amounts" }));
  expect(screen.queryByText("₱37,536.00")).not.toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Sample spending chart hidden" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Transactions" }));
  expect(screen.queryByText("+₱15,000.00")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show sample amounts" }));
  expect(screen.getByText("+₱15,000.00")).toBeVisible();
  expect(screen.getByRole("link", { name: "Open full PISO demo" })).toHaveAttribute("href", "/preview");
});
