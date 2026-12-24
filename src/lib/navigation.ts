import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

/** For server actions: drops pages cached in the browser, so the next one shows the change. */
export function refreshAndGo(path: string): never {
  revalidatePath("/", "layout");
  redirect(path);
}
