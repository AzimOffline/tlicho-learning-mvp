import { PrivacyPolicy } from "../../../components/privacy-policy";

export default function PrivacyPage() {
  return (
    <PrivacyPolicy
      backHref="/"
      email={process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@peakhop.app"}
    />
  );
}
