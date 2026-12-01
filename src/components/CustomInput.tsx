import React from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Control } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { signInFormSchema } from "@/lib/utils";

interface CustomInput {
  control: Control<z.infer<typeof signInFormSchema>>;
  name: keyof z.infer<typeof signInFormSchema>;
  label: string;
  placeholder: string;
}

const CustomInput = ({ control, name, label, placeholder }: CustomInput) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <div className="form-item">
          <FormItem>
            <FormLabel className="form-label">{label}</FormLabel>
            <div className="flex w-full flex-col">
              <FormControl>
                <Input
                  placeholder={placeholder}
                  className="input-class"
                  type={name === "password" || name === "ssn" ? "password" : name === "email" ? "email" : "text"}
                  inputMode={name === "ssn" ? "numeric" : undefined}
                  autoComplete={name === "ssn" ? "off" : undefined}
                  {...field}
                />
              </FormControl>
              <FormMessage className="form-message mt-2" />
            </div>
          </FormItem>
        </div>
      )}
    />
  );
};

export default CustomInput;
