// Owner: Lingesh — land route guide (work split page 8, task 6).
// TODO: two illustrated step flows. Link only to official government portals. Verify every step before demo.
import { Card, PageHeader } from "../components/ui";

export default function LandRoute() {
  return (
    <div>
      <PageHeader title="How to secure the land" owner="Lingesh" />
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Government land">
          <ol className="list-decimal pl-5 text-sm"><li>TODO: allotment application steps</li><li>TODO: documents</li><li>TODO: approvals</li></ol>
        </Card>
        <Card title="Private land">
          <ol className="list-decimal pl-5 text-sm"><li>TODO: negotiation</li><li>TODO: title check</li><li>TODO: conversion / permissions</li></ol>
        </Card>
      </div>
    </div>
  );
}
