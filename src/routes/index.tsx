import { createFileRoute, redirect } from '@tanstack/react-router';
import { legacyLinkTarget } from '@/lib/legacy-links';

export const Route = createFileRoute('/')({
  beforeLoad: ({ location }) => {
    throw redirect({ ...(legacyLinkTarget(location.hash) ?? { to: '/home' }), replace: true });
  },
});
