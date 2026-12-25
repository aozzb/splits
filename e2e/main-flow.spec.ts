import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./sign-in";

/** One person's line on the Balances tab. */
const balanceOf = (page: Page, name: string) =>
  page.getByRole("region", { name: "Balances" }).getByRole("listitem").filter({ hasText: name });

test("two people share an expense and settle up", async ({ browser }) => {
  const asha = await signInAs(browser, "Asha");
  const ravi = await signInAs(browser, "Ravi");

  await test.step("Asha creates a group and an invite link", async () => {
    await asha.goto("/");
    await asha.getByRole("link", { name: "New group" }).click();
    await asha.getByLabel("Group name").fill("Hampi weekend");
    await asha.getByRole("button", { name: "Create group" }).click();
    await expect(asha.getByRole("heading", { name: "Hampi weekend" })).toBeVisible();
    await asha.getByRole("link", { name: "Invite" }).click();
    await asha.getByRole("button", { name: "Create link" }).click();
  });

  await test.step("Ravi joins with the link", async () => {
    await ravi.goto(await asha.getByLabel("Link").inputValue());
    await ravi.getByRole("button", { name: "Join group" }).click();
    await expect(ravi.getByText("2 members · 0 expenses")).toBeVisible();
  });

  await test.step("Asha adds an expense, split equally", async () => {
    await asha.getByRole("link", { name: "Group", exact: true }).click();
    await asha.getByRole("link", { name: "Add expense" }).click();
    await asha.getByLabel("Amount").fill("1500.50");
    await asha.getByLabel("Description").fill("Train tickets");
    await asha.getByRole("button", { name: "Save expense" }).click();
    await expect(asha.getByRole("listitem").filter({ hasText: "Train tickets" })).toContainText(
      "₹1,500.50",
    );
  });

  await test.step("both see who owes what", async () => {
    await asha.getByRole("link", { name: "Balances" }).click();
    await expect(balanceOf(asha, "You")).toContainText("+₹750.25");
    await expect(balanceOf(asha, "Ravi")).toContainText("−₹750.25");

    await ravi.getByRole("link", { name: "Balances" }).click();
    await expect(balanceOf(ravi, "You")).toContainText("−₹750.25");
    await expect(balanceOf(ravi, "Asha")).toContainText("+₹750.25");
  });

  await test.step("Ravi records the payment", async () => {
    await ravi.getByRole("link", { name: "Record that you paid Asha" }).click();
    await expect(ravi.getByLabel("Amount")).toHaveValue("750.25");
    await ravi.getByRole("button", { name: "Record payment" }).click();
    await expect(ravi.getByText("Everyone is settled up.")).toBeVisible();
  });

  await test.step("Asha sees it too", async () => {
    await asha.reload();
    await expect(asha.getByText("Everyone is settled up.")).toBeVisible();
    await expect(balanceOf(asha, "You")).toContainText("₹0.00");
    await expect(asha.getByRole("link", { name: /Ravi paid you/ })).toContainText("₹750.25");
  });
});
