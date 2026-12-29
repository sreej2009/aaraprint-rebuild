import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { confirmEntry, expect, openTool, settleAnimations, test } from './fixtures';

/**
 * The whole way of an order (features/backoffice): a customer designs a calendar and checks out,
 * the team gives it to a vendor who makes calendars, and the vendor signs in, downloads the print
 * file and moves the work on. Then the team's product edits. Fictional details only.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const SLUG = 'calendar-acrylic-wall';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  page.setDefaultTimeout(15_000);
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
});
test.afterEach(() => {
  expect(errors, 'console errors').toEqual([]);
});

/** The shop's own header and bottom menu are checked in a11y.spec.ts; `within` leaves them out. */
async function check(page: Page, label: string, within = 'body') {
  await settleAnimations(page);
  const { violations } = await new AxeBuilder({ page }).include(within).withTags(TAGS).analyze();
  expect(violations.map((v) => `${label}: ${v.id} ${v.nodes[0]?.html.slice(0, 160)}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${label}: sideways scroll`).toBeLessThanOrEqual(0);
}

async function openAdmin(page: Page, path = '/admin') {
  await page.goto(path);
  await page.getByRole('button', { name: 'Open admin' }).click();
}

test('an order goes from the cart to admin, to the vendor, and back', async ({ page, isMobile }) => {
  test.setTimeout(180_000);
  // Design, approve, add to cart.
  await page.goto(`/products/${SLUG}`);
  const start = page.getByRole('link', { name: /Start designing/ }).first();
  await start.scrollIntoViewIfNeeded();
  await start.click();
  await confirmEntry(page);
  await openTool(page, 'Text');
  const sheet = page.getByRole('dialog', { name: 'Text' });
  await (((await sheet.count()) > 0 ? sheet : page).getByRole('button', { name: 'Add heading' })).click();
  await page.keyboard.type('Test Traders 2027');
  const editSheet = page.getByRole('dialog', { name: 'Edit text' });
  if (await editSheet.isVisible()) await editSheet.getByRole('button', { name: 'Done' }).click();
  else await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
  await page.getByRole('button', { name: isMobile ? /^(Next|Continue|Review)/ : 'Continue', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Review your design' });
  await review.getByRole('button', { name: 'Approve and continue' }).click();
  await review.getByRole('button', { name: 'Continue as guest' }).click();
  await page.waitForURL(/\?designId=/);
  await page.getByTestId('add-to-cart').click();
  await page.getByRole('link', { name: 'View cart' }).click();
  await page.getByRole('link', { name: 'Go to checkout' }).click();

  // Checkout: says it is a preview, asks for what is missing, then places the order.
  await expect(page.getByText('They aren’t sent to Aaraprint')).toBeVisible();
  await page.getByTestId('place-order').click();
  await expect(page.getByText('Enter your name.')).toBeVisible();
  await expect(page.getByLabel(/Full name/)).toBeFocused();
  await check(page, 'checkout', 'main');
  for (const [label, value] of [
    ['Full name', 'Test Customer'],
    ['Mobile number', '98765 43210'],
    ['Email', 'customer@example.com'],
    ['House number and street', '1 Test Street'],
    ['Town or city', 'Testville'],
    ['State', 'Test State'],
    ['PIN code', '600001'],
  ] as const) await page.getByLabel(new RegExp(`^${label}`)).fill(value);
  await page.getByTestId('place-order').click();
  const placed = page.getByTestId('order-placed');
  await expect(placed).toBeVisible({ timeout: 45_000 });
  const orderId = (await placed.getAttribute('data-order-id'))!;
  await check(page, 'order placed', 'main');
  await page.goto('/cart');
  await expect(page.getByText('Your cart is empty')).toBeVisible();

  // Admin adds a vendor for the calendar and one for pens.
  await openAdmin(page, '/admin/vendors');
  const addVendor = async (name: string, login: string, choose: (dialog: ReturnType<Page['getByRole']>) => Promise<void>) => {
    await page.getByRole('button', { name: 'Add vendor' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add vendor' });
    await dialog.getByLabel(/^Business name/).fill(name);
    await dialog.getByLabel(/^Login ID/).fill(login);
    await dialog.getByLabel(/^Password/).fill('test-pass-1');
    await choose(dialog);
    if (login === 'calendars') await check(page, 'vendor form');
    await dialog.getByRole('button', { name: 'Save vendor' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('vendor-credentials')).toContainText(login);
  };
  await addVendor('Test Pens', 'pens', (d) => d.getByRole('checkbox', { name: 'Pens' }).click());
  await addVendor('Test Calendars', 'calendars', async (d) => {
    await d.getByLabel(/^Single products/).fill('acrylic wall');
    await d.getByRole('button', { name: /Acrylic Wall Calendar/ }).click();
  });
  await check(page, 'vendors');

  // The order is waiting; the vendor who makes it comes first.
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Orders' }).click();
  await expect(page.getByTestId('admin-orders')).toContainText('Needs a vendor');
  await check(page, 'orders');
  await page.getByRole('link', { name: orderId }).click();
  await expect(page.getByText('customer@example.com')).toBeVisible();
  const form = page.getByTestId('assign-form');
  await expect(form.locator('optgroup').first()).toHaveAttribute('label', 'Makes this product');
  await expect(form.locator('optgroup').first().locator('option')).toHaveText(['Test Calendars']);
  await form.getByLabel(/^Vendor/).selectOption({ label: 'Test Calendars' });
  await form.getByLabel(/^Needed by/).fill('2027-01-15');
  await form.getByLabel(/^Instructions/).fill('Pack flat');
  await check(page, 'order');
  await form.getByRole('button', { name: 'Assign to vendor' }).click();
  await expect(page.getByTestId('line-assignment')).toContainText('Test Calendars');

  // The vendor sees the work, not the customer, and downloads the file.
  await page.goto('/vendor');
  await check(page, 'vendor sign in');
  await page.getByLabel(/^Login ID/).fill('calendars');
  await page.getByLabel(/^Password/).fill('wrong-pass');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('don’t match');
  await page.getByLabel(/^Password/).fill('test-pass-1');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const job = page.getByTestId('vendor-job');
  await expect(job).toContainText(orderId);
  await expect(job).toContainText('Pack flat');
  await expect(job).toContainText('Portrait, 8 in wide × 12 in high');
  await expect(job.getByRole('img', { name: 'Approved design for Acrylic Wall Calendar' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Test Customer');
  await expect(page.locator('body')).not.toContainText('₹');
  await check(page, 'vendor orders');
  const [download] = await Promise.all([page.waitForEvent('download'), job.getByTestId('download-file').first().click()]);
  expect(download.suggestedFilename()).toMatch(new RegExp(`^${orderId}_1_.*_front\\.png$`));
  const png = await readFile(await download.path());
  // A PNG that knows its print size, with real artwork, not an empty sheet.
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  expect(png.toString('latin1', 37, 41)).toBe('pHYs');
  const inkPixels = await page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(400, Math.round((400 * picture.height) / picture.width));
    const context = canvas.getContext('2d')!;
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return context.getImageData(0, 0, canvas.width, canvas.height).data.filter((v, i) => i % 4 === 3 && v > 100).length;
  }, png.toString('base64'));
  expect(inkPixels).toBeGreaterThan(200);
  test.info().annotations.push({ type: 'print file', description: `${width} × ${height}, ${Math.round(png.readUInt32BE(41) * 0.0254)} DPI, ${png.length} bytes` });

  for (const action of ['Accept', 'Start printing', 'Mark as ready', 'Mark as dispatched']) await job.getByRole('button', { name: action, exact: true }).click();
  await expect(page.getByText('No work waiting')).toBeVisible();

  // The team sees it done and closes the order. The session is per tab, so admin is still open.
  await page.goto(`/admin?order=${orderId}`);
  await expect(page.getByTestId('line-assignment')).toContainText('Dispatched');
  await page.getByRole('button', { name: 'Mark as delivered' }).click();
  await expect(page.getByRole('main')).toContainText('Delivered');
  if (isMobile) await check(page, 'closed order');
});

test('admin edits a product and switches it to Coming Soon', async ({ page }) => {
  await openAdmin(page, '/admin/products');
  await page.getByLabel('Search').fill('acrylic wall calendar');
  const row = page.locator(`[data-testid="product-row"][data-slug="${SLUG}"]`);
  await check(page, 'products');
  await row.getByRole('button', { name: /^Edit/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Name/).fill('Test Wall Calendar');
  const first = dialog.getByTestId('variant-price').first();
  await first.fill('1000');
  await dialog.getByLabel('Change all prices by %').fill('10');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(first).toHaveValue('1100');
  await first.fill('5');
  await check(page, 'product form');
  await dialog.getByRole('button', { name: 'Save product' }).click();
  await expect(row).toContainText('Test Wall Calendar');
  await expect(row).toContainText('from ₹5');

  await page.goto(`/products/${SLUG}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Test Wall Calendar' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Start designing/ }).first()).toBeVisible();

  await page.goto('/admin/products');
  await page.getByLabel('Search').fill('test wall');
  await row.getByRole('switch').click();
  await expect(row).toContainText('Coming Soon');
  await page.goto(`/products/${SLUG}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Test Wall Calendar' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Start designing/ })).toHaveCount(0);

  // Undo puts the catalogue's own product back.
  await page.goto('/admin/products');
  await page.getByLabel('Search').fill('test wall');
  await row.getByRole('button', { name: /^Edit/ }).click();
  await dialog.getByRole('button', { name: 'Undo all changes' }).click();
  await page.goto(`/products/${SLUG}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Acrylic Wall Calendar' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Start designing/ }).first()).toBeVisible();
});
