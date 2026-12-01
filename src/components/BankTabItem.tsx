import Link from "next/link";
import { cn } from "@/lib/utils";

export const BankTabItem = ({ account, appwriteItemId, pathname }: BankTabItemProps) => {
  const isActive = appwriteItemId === account.appwriteItemId;

  return (
    <Link
      href={{ pathname, query: { id: account.appwriteItemId } }}
      scroll={false}
      aria-current={isActive ? "page" : undefined}
      className={cn("banktab-item", { "border-blue-600": isActive })}
    >
      <p className={cn("text-16 line-clamp-1 flex-1 font-medium text-gray-500", {
        "text-blue-600": isActive,
      })}>
        {account.name}
      </p>
    </Link>
  );
};
