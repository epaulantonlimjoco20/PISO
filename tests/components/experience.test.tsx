import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ usePathname: () => "/app/budgets/categories", useRouter: () => ({ refresh:vi.fn() }) }));
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { InstallPanel } from "@/components/pwa/install-panel";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { WalletForm } from "@/features/finance/forms";
import { ProfileForm } from "@/features/account/profile-form";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches:false, addEventListener:vi.fn(), removeEventListener:vi.fn() }) as unknown as MediaQueryList));
  vi.spyOn(navigator,"onLine","get").mockReturnValue(true);
  localStorage.clear(); delete document.documentElement.dataset.preference; delete document.documentElement.dataset.theme;
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it("labels stale records offline, blocks submissions, preserves inputs, and offers manual refresh on reconnect", async () => {
  const fetcher=vi.fn(); vi.stubGlobal("fetch",fetcher);
  render(<PwaProvider><WalletForm /></PwaProvider>);
  fireEvent.change(screen.getByLabelText("Wallet name"),{target:{value:"Keep this draft"}});
  act(() => { vi.spyOn(navigator,"onLine","get").mockReturnValue(false); window.dispatchEvent(new Event("offline")); });
  expect(screen.getByText(/Displayed records may be out of date/)).toBeVisible();
  expect(screen.getByRole("button",{name:"Create wallet"})).toBeDisabled();
  fireEvent.submit(screen.getByRole("button",{name:"Create wallet"}).closest("form")!);
  expect(fetcher).not.toHaveBeenCalled(); expect(screen.getByRole("alert")).toHaveTextContent("not been submitted");
  act(() => { vi.spyOn(navigator,"onLine","get").mockReturnValue(true); window.dispatchEvent(new Event("online")); });
  expect(screen.getByRole("button",{name:"Refresh"})).toBeVisible();
  expect(screen.getByLabelText("Wallet name")).toHaveValue("Keep this draft");
});
it("keeps install guidance honest until the browser offers a prompt", async () => {
  render(<PwaProvider><InstallPanel /></PwaProvider>);
  expect(screen.queryByRole("button",{name:"Install PISO"})).not.toBeInTheDocument();
  const prompt=vi.fn().mockResolvedValue(undefined), event=new Event("beforeinstallprompt",{cancelable:true});
  Object.assign(event,{prompt,userChoice:Promise.resolve({outcome:"dismissed"})});
  act(() => { window.dispatchEvent(event); }); expect(event.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole("button",{name:"Install PISO"}));
  await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
  expect(screen.queryByText("PISO is running as an app.")).not.toBeInTheDocument();
});
it("opens a labeled mobile drawer, preserves the current page, and restores focus", async () => {
  render(<MobileMenu account label="More account pages" links={[["Category budgets","/app/budgets/categories"],["Bills","/app/bills"]]} />);
  const trigger=screen.getByRole("button",{name:"More account pages"}); fireEvent.click(trigger);
  expect(screen.getByRole("dialog",{name:"Your money space"})).toBeVisible();
  expect(screen.getByRole("link",{name:"Category budgets"})).toHaveAttribute("aria-current","page");
  expect(document.body.style.overflow).toBe("hidden");
  fireEvent.click(screen.getByRole("button",{name:"Close navigation"}));
  await waitFor(() => expect(trigger).toHaveFocus()); expect(document.body.style.overflow).toBe("");
});
it("follows an existing system preference and switches light/dark with one icon button", async () => {
  const callbacks: Array<() => void>=[]; const media={matches:false,addEventListener:(_name:string,callback:()=>void)=>callbacks.push(callback),removeEventListener:vi.fn()};
  vi.mocked(window.matchMedia).mockReturnValue(media as unknown as MediaQueryList);
  localStorage.setItem("piso-theme","system");
  render(<ThemeProvider><ThemeToggle /></ThemeProvider>);
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Switch to dark mode"})).toHaveAttribute("aria-pressed","false");
  act(() => { media.matches=true; callbacks.at(-1)!(); });
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(screen.getByRole("button",{name:"Switch to light mode"})).toHaveAttribute("aria-pressed","true");
  act(() => { media.matches=false; callbacks.at(-1)!(); });
  fireEvent.click(screen.getByRole("button",{name:"Switch to dark mode"}));
  expect(localStorage.getItem("piso-theme")).toBe("dark"); expect(document.documentElement.dataset.theme).toBe("dark");
  act(() => { callbacks.at(-1)!(); }); expect(document.documentElement.dataset.theme).toBe("dark");
  fireEvent.click(screen.getByRole("button",{name:"Switch to light mode"}));
  expect(localStorage.getItem("piso-theme")).toBe("light"); expect(document.documentElement.dataset.theme).toBe("light");
});
it("saves profile appearance without overwriting independent notification preferences", async () => {
  const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({message:"Saved"})}); vi.stubGlobal("fetch",fetcher);
  render(<ProfileForm initial={{displayName:"Ana",timezone:"Asia/Manila",theme:"LIGHT",currency:"PHP",language:"en",hideBalances:false,notificationsEnabled:true}} />);
  fireEvent.click(screen.getByRole("button",{name:"Switch to dark mode"}));
  fireEvent.click(screen.getByRole("button",{name:"Save preferences"}));
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({theme:"DARK",updateNotifications:false});
});
