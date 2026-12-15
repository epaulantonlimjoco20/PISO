import type { Instrumentation } from "next";
import { recordOperationalError } from "@/lib/observability";
export const onRequestError:Instrumentation.onRequestError=(error)=>{recordOperationalError("render",error);};
