import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { PreviewTransactions } from "@/features/preview/transactions";

describe("sample transaction exploration",()=>{
  it("combines filters, explains empty results, and resets",()=>{
    render(<PreviewTransactions/>);
    expect(screen.getByText("Lunch at the canteen")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Wallet"),{target:{value:"GCash"}});
    expect(screen.queryByText("Lunch at the canteen")).not.toBeInTheDocument();
    expect(screen.getByText("Coffee with friends")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"),{target:{value:"does not exist"}});
    expect(screen.getByText("No matching transactions")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:/Clear/}));
    expect(screen.getByText("Lunch at the canteen")).toBeInTheDocument();
    expect(screen.getByText("Monthly allowance")).toBeInTheDocument();
  });
  it("follows an initial wallet selection",()=>{
    render(<PreviewTransactions initialWallet="Cash"/>);
    expect(screen.getByLabelText("Wallet")).toHaveValue("Cash");
    expect(screen.queryByText("Coffee with friends")).not.toBeInTheDocument();
  });
});
