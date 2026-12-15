# Modularity lens

- Follow actual consumers from routes, feature public modules, shared shell or registry.
  Compare type edges, static runtime edges and deferred imports. Check query
  identity, eager delivery and test-only reachability when a shared import moves.
- Prefer the current owner. Routes compose features, neutral helpers belong in shared
  modules and Reference Data provides shared reads. Keep feature-only defaults,
  authorization and write policy with their owner. See the
  [feature ownership rules](../../../../docs/rules/routing-and-data.md#feature-based-modules)
  and [registry rules](../../../../docs/rules/ui-and-registry.md).
- Rank a seam by the concrete dependency, behavior or maintenance consequence it
  resolves. Use size and churn to select source to inspect. Confirm callers and describe
  the test or controlled comparison that could verify the seam.

Orders and Onboarding share [order status definitions](../../../../src/lib/order-status.ts).
Check both consumers when changing codes, label keys, tones or the fulfillment subset.
Keep Onboarding independent of the Orders feature.
