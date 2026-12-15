import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
import { OnboardingWizard } from "@/features/onboarding/wizard";
import { emptySetup } from "@/features/onboarding/domain";
afterEach(() => vi.unstubAllGlobals());
function setup(initialStep = 0) {
  const fetchMock = vi.fn().mockImplementation(async (_url: string, options: { body: string }) => {
    const body = JSON.parse(options.body);
    return { ok: true, json: async () => ({ draft: { payload: body.payload, version: body.version + 1, step: body.finish ? 5 : body.step, completed: body.finish } }) };
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<OnboardingWizard displayName="Ana" editing={false} initial={{ payload: { ...emptySetup, walletName: initialStep ? "Cash" : "" }, step: initialStep, version: initialStep ? 1 : 0, completed: false }} />);
  return fetchMock;
}
it("creates a wallet through the guided flow and skips every optional step", async () => {
  const fetchMock = setup();
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
  await screen.findByRole("heading", { name: "Where do you keep your money?" });
  fireEvent.change(screen.getByLabelText("Wallet name"), { target: { value: "Cash" } });
  fireEvent.change(screen.getByLabelText("Opening balance (PHP)"), { target: { value: "123.45" } });
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
  await screen.findByRole("heading", { name: "When does your money come in?" });
  fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
  await screen.findByRole("heading", { name: "What matters most to you?" });
  fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
  await screen.findByRole("heading", { name: "Want to plan your spending?" });
  fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
  await screen.findByRole("heading", { name: "You’re all set!" });
  expect(screen.getByRole("link", { name: /Go to My Dashboard/ })).toHaveAttribute("href", "/app");
  const submitted = JSON.parse(fetchMock.mock.calls.at(-1)![1].body);
  expect(submitted.finish).toBe(true); expect(submitted.payload.openingBalance).toBe("123.45"); expect(submitted.payload.frequency).toBe("MANUAL");
});
it("resumes saved progress and preserves wallet values when going back", async () => {
  setup(2); expect(screen.getByRole("heading", { name: "When does your money come in?" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  await waitFor(() => expect(screen.getByLabelText("Wallet name")).toHaveValue("Cash"));
});
it("shows wallet errors before attempting persistence", async () => {
  const fetchMock = setup(1);
  fireEvent.change(screen.getByLabelText("Opening balance (PHP)"), { target: { value: "1.234" } });
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
  expect(screen.getByRole("alert")).toHaveTextContent(/check the highlighted/); expect(fetchMock).not.toHaveBeenCalled();
});
