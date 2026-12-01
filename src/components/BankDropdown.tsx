"use client";

import Image from "next/image";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatAmount } from "@/lib/utils";

export const BankDropdown = ({ accounts, value, onChange, otherStyles }: BankDropdownProps) => (
  <Select value={value} onValueChange={onChange}>
    <SelectTrigger className={`flex w-full gap-3 bg-white md:w-[300px] ${otherStyles ?? ""}`}>
      <Image src="/icons/credit-card.svg" width={20} height={20} alt="" />
      <SelectValue placeholder="Select an account" />
    </SelectTrigger>
    <SelectContent className={`w-full bg-white md:w-[300px] ${otherStyles ?? ""}`} align="end">
      <SelectGroup>
        <SelectLabel className="py-2 font-normal text-gray-500">Source account</SelectLabel>
        {accounts.map((account) => (
          <SelectItem key={account.appwriteItemId} value={account.appwriteItemId} className="cursor-pointer border-t">
            <span className="text-16 font-medium">{account.name}</span>
            <span className="ml-2 text-14 text-blue-600">{formatAmount(account.currentBalance)}</span>
          </SelectItem>
        ))}
      </SelectGroup>
    </SelectContent>
  </Select>
);
