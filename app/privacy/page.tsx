import { PrivacyPolicy } from "@/components/privacy-policy";
import { isDemoMode } from "@/lib/demo-mode";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "Privacy Policy | Learn Tłı̨chǫ",
  "How Learn Tłı̨chǫ handles your data: the mobile app collects nothing and keeps progress on your device.",
  "/privacy"
);

export default function PrivacyPage() {
  return (
    <PrivacyPolicy
      backHref={isDemoMode() ? "/demo" : "/learn"}
      email={process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@peakhop.app"}
    />
  );
}
