import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/auth/auth-form";
afterEach(() => vi.unstubAllGlobals());
it("shows signup inline errors and never sends invalid credentials", () => {
  const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
  render(<AuthForm mode="signup" enabled />);
  fireEvent.submit(screen.getByRole("form"));
  expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});
it("supports an accessible password visibility toggle", () => {
  render(<AuthForm mode="login" enabled />);
  expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Show password" }));
  expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute("type", "text");
});
it("requests a reset email and starts the resend cooldown", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ message: "If this address is eligible, an email will arrive shortly.", cooldown: 60 }) });
  vi.stubGlobal("fetch", fetchMock); render(<AuthForm mode="forgot" enabled />);
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ana@example.com" } }); fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Try again in 60s" })).toBeDisabled());
  expect(fetchMock).toHaveBeenCalledTimes(1); expect(screen.getByRole("status")).toHaveTextContent(/If this address is eligible/);
});
it("retains entered email after a recoverable network failure", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline"))); render(<AuthForm mode="login" enabled />);
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ana@example.com" } }); fireEvent.change(screen.getByLabelText("Password", { exact: true }), { target: { value: "passphrase" } }); fireEvent.submit(screen.getByRole("form"));
  await screen.findByRole("alert"); expect(screen.getByLabelText("Email address")).toHaveValue("ana@example.com");
});
