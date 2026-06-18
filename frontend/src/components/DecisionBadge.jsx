import { Badge } from "@/components/ui/badge";
import { CheckCircle2, AlertCircle, ShieldAlert } from "lucide-react";

const MAP = {
  fulfill: { label: "Ready to fulfill", variant: "success", Icon: CheckCircle2 },
  review: { label: "Needs review", variant: "warning", Icon: AlertCircle },
  hold: { label: "On hold", variant: "destructive", Icon: ShieldAlert },
};

export default function DecisionBadge({ decision }) {
  const cfg = MAP[decision] || { label: decision, variant: "secondary", Icon: AlertCircle };
  const { label, variant, Icon } = cfg;
  return (
    <Badge variant={variant} className="gap-1">
      <Icon className="h-3 w-3" />
      {label}
    </Badge>
  );
}
