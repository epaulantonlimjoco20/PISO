import { Wallet, ArrowLeftRight, CalendarDays, Calculator, ChartNoAxesColumnIncreasing, Target, Bell, SlidersHorizontal } from "lucide-react";

export const features = [
  { title: "All your wallets, one place", description: "Track cash, e-wallets, and bank accounts together. Enter your own records, with no bank connections.", icon: Wallet },
  { title: "The little things add up", description: "Record everyday expenses and income so your spending has a story you can actually follow.", icon: ArrowLeftRight },
  { title: "Make your money last", description: "A daily spending guide built from your available funds, protected essentials, and next income date.", icon: CalendarDays },
  { title: "Can I afford this?", description: "Preview a purchase’s effect on your available money before making a decision.", icon: Calculator },
  { title: "Budgets that make sense", description: "Set category limits for the way you live, and see when spending approaches them.", icon: SlidersHorizontal },
  { title: "Small steps. Real goals.", description: "Allocate existing funds toward the things that matter, from tuition to an emergency fund.", icon: Target },
  { title: "Keep bills on your radar", description: "Plan for upcoming obligations and reserve funds before their due dates arrive.", icon: Bell },
  { title: "See the bigger picture", description: "Understand spending patterns with clear category breakdowns and useful cash flow summaries.", icon: ChartNoAxesColumnIncreasing },
];
export const steps = [
  { title: "Make yourself at home", description: "Create an account and tell PISO what your money routine looks like." },
  { title: "Bring your wallets together", description: "Add tracked balances and choose your next income date or a manual budget period." },
  { title: "Track the everyday", description: "Record expenses, income, and transfers as they happen." },
  { title: "Find your breathing room", description: "See where you stand and plan the days ahead with more clarity." },
];
export const faqs = [
  { q: "Can I use PISO to manage my money today?", a: "PISO includes account setup, wallets, transactions, budgets, savings, bills, and insights. Account services must be configured by the operator; live-service acceptance is still pending. You can always explore the public preview with labeled sample data." },
  { q: "Does PISO connect to my bank or e-wallet?", a: "No. PISO is designed for manually entered records. Tracked balances reflect what you enter and are not verified bank or e-wallet balances. PISO is not affiliated with the wallet providers shown in examples." },
  { q: "Is PISO free?", a: "The plan is to offer the core personal budgeting experience for free. Public accounts and final pricing terms have not launched. There is no payment collection in this preview." },
  { q: "What happens to data in the preview?", a: "The preview uses illustrative records bundled with the application. It does not save financial information or create accounts. Theme and preview privacy preferences can be saved in your browser. No bank credentials are requested." },
  { q: "Will it work on my phone?", a: "PISO adapts to mobile, tablet, and desktop browsers. Supported browsers can add it to your home screen from the Install PISO page. Installation requires HTTPS outside localhost. Offline navigation shows a private fallback without account data; recording changes needs a connection." },
  { q: "How will the daily spending guide work?", a: "The guide divides eligible wallet funds, minus funded reservations, by remaining budget days. Today is included and the next income day is excluded. Expected income is never counted as money already received. The preview explains an illustrative calculation." },
  { q: "Is PISO a bank or a financial adviser?", a: "No. PISO is a personal record-keeping and planning tool. It does not hold money, move real funds, verify balances, or give individualized financial advice." },
];
