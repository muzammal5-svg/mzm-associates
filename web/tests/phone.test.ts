import { describe, expect, it } from "vitest";
import { clientStep1Schema } from "@/components/clients/clientSchema";
import { formatPhoneDisplay, isValidPhone, normalisePhone } from "@/lib/phone";

describe("international phone numbers", () => {
  it.each([
    "1234567",
    "123456789012345678",
    "+44 7700 900077",
    "+971 (50) 123-4567",
    "+966-50-123-4567",
    "+1 (202) 555-0123",
    "+92 300 1234567",
    "0300 123-4567",
  ])("accepts %s", (phone) => {
    expect(isValidPhone(phone)).toBe(true);
  });

  it.each(["123456", "1234567890123456789", "++44 7700 900077", "+44 (7700 900077"])(
    "rejects malformed or out-of-range number %s",
    (phone) => {
      expect(isValidPhone(phone)).toBe(false);
    }
  );

  it("removes separators without rewriting local or international prefixes", () => {
    expect(normalisePhone("+44 (7700) 900-077")).toBe("+447700900077");
    expect(normalisePhone("0300 123-4567")).toBe("03001234567");
    expect(normalisePhone("+971 50 123 4567")).toBe("+971501234567");
    expect(formatPhoneDisplay("+447700900077")).toBe("+447700900077");
  });

  it("accepts international phone and WhatsApp values in the client form schema", () => {
    const result = clientStep1Schema.safeParse({
      full_name: "Test Client",
      phone: "+44 7700 900077",
      whatsapp_same: false,
      whatsapp: "+971 (50) 123-4567",
    });

    expect(result.success).toBe(true);
  });

  it("keeps WhatsApp optional while requiring the main client phone", () => {
    const optionalWhatsapp = clientStep1Schema.safeParse({
      full_name: "Test Client",
      phone: "0300 1234567",
      whatsapp_same: false,
      whatsapp: " ",
    });
    const missingPhone = clientStep1Schema.safeParse({
      full_name: "Test Client",
      phone: "",
      whatsapp_same: true,
    });

    expect(optionalWhatsapp.success).toBe(true);
    expect(missingPhone.success).toBe(false);
  });
});
