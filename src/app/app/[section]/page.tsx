import {notFound} from "next/navigation";
import {requireProfile} from "@/lib/auth/profile";
// All implemented account sections now have concrete routes.
export default async function UnknownAccountPage(){await requireProfile(true);notFound();}
