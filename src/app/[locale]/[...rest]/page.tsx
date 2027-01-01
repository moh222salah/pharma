import { notFound } from "next/navigation";

// Any address no screen claims lands on the app's own 404 rather than the framework's.
export default function Unknown() {
  notFound();
}
