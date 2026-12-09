export type Gender = "Male" | "Female" | "Other";

export type RaceCategory = "3K Fun Run";

export type RegistrationFormData = {
  name: string;
  mobile: string;
  email: string;
  age: number;
  gender: Gender;
  raceCategory: RaceCategory;
};

export type CreateOrderResponse = {
  success: boolean;
  orderId: string;
  amount: number;
  currency: "INR";
  keyId: string;
  message?: string;
};

export type VerifyPaymentResponse = {
  success: boolean;
  registrationId?: string;
  paymentId?: string;
  message?: string;
};
