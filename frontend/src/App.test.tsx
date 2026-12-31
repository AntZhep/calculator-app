import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("parses the expression and sends each operation to the API", async () => {
  const fetchStub = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ result: "12" }))
    .mockResolvedValueOnce(Response.json({ result: "14" }));
  vi.stubGlobal("fetch", fetchStub);
  render(<App />);

  await act(async () => {
    for (const name of ["2", "Add", "3", "Multiply", "4", "Equals"]) {
      fireEvent.click(screen.getByRole("button", { name }));
    }
  });

  expect(await screen.findByText("14")).toBe(screen.getByRole("status"));
  expect(fetchStub.mock.calls.map(([url, init]) => [url, init?.body])).toEqual([
    ["/api/v1/operations/multiply", '{"operands":["3","4"]}'],
    ["/api/v1/operations/add", '{"operands":["2","12"]}'],
  ]);
});
