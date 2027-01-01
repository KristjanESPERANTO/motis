import { expect, test } from '@playwright/test';

test('handles failed debug layer requests', async ({ page }) => {
	let graphRequests = 0;
	let elevatorRequests = 0;
	const pageErrors: string[] = [];
	const consoleErrors: string[] = [];

	page.on('pageerror', (error) => pageErrors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') {
			consoleErrors.push(message.text());
		}
	});

	await page.route('**/api/v1/map/initial', (route) =>
		route.fulfill({ json: { lat: 48.137154, lon: 11.576124, zoom: 17, serverConfig: {} } })
	);
	await page.route('**/api/v1/rentals**', (route) =>
		route.fulfill({
			json: { providerGroups: [], providers: [], stations: [], vehicles: [], zones: [] }
		})
	);
	await page.route('**/api/v1/map/levels**', (route) => route.fulfill({ json: [0] }));
	await page.route(/\/api\/matches$/, (route) =>
		route.fulfill({ status: 500, json: { error: 'matches failed' } })
	);
	await page.route(/\/api\/debug\/flex/, (route) =>
		route.fulfill({ status: 500, json: { error: 'flex failed' } })
	);
	await page.route(/\/api\/graph$/, (route) => {
		graphRequests += 1;
		return route.fulfill({ status: 500, json: { error: 'graph failed' } });
	});
	await page.route(/\/api\/elevators$/, (route) => {
		elevatorRequests += 1;
		return route.fulfill({ status: 500, json: { error: 'elevators failed' } });
	});

	await page.goto('/?debug');
	const debugButton = page.getByRole('button', { name: 'Toggle debug mode' });
	await expect(debugButton).toBeVisible();
	await debugButton.click();

	await expect.poll(() => graphRequests).toBeGreaterThan(0);
	await expect.poll(() => elevatorRequests).toBeGreaterThan(0);
	await expect
		.poll(() => consoleErrors.filter((message) => message.includes('Failed to fetch debug')))
		.toEqual(
			expect.arrayContaining([
				expect.stringContaining('Failed to fetch debug matches'),
				expect.stringContaining('Failed to fetch debug flex'),
				expect.stringContaining('Failed to fetch debug graph'),
				expect.stringContaining('Failed to fetch debug elevators')
			])
		);
	expect(pageErrors).toEqual([]);
});
