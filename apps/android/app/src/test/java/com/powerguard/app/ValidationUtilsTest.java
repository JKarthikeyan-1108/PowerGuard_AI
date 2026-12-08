package com.powerguard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import com.powerguard.app.utils.ValidationUtils;

import org.junit.Test;

public class ValidationUtilsTest {

    @Test
    public void validatesEmailCorrectly() {
        assertTrue(ValidationUtils.isValidEmail("consumer@powerguard.io"));
        assertFalse(ValidationUtils.isValidEmail("not-an-email"));
        assertFalse(ValidationUtils.isValidEmail(""));
    }

    @Test
    public void validatesStrongPasswordRulesMatchingBackend() {
        assertTrue(ValidationUtils.isValidStrongPassword("SecurePass1"));
        assertFalse(ValidationUtils.isValidStrongPassword("lowercase1"));
        assertFalse(ValidationUtils.isValidStrongPassword("NoDigitsHere"));
        assertFalse(ValidationUtils.isValidStrongPassword("Short1A"));
    }

    @Test
    public void validatesInternationalPhoneNumbers() {
        assertTrue(ValidationUtils.isValidPhone("+919876543210"));
        assertTrue(ValidationUtils.isValidPhone("+14155552671"));
        assertFalse(ValidationUtils.isValidPhone("123"));
        assertFalse(ValidationUtils.isValidPhone("abc"));
    }

    @Test
    public void validatesIndianMobileNumbersAndCountryFormatting() {
        assertTrue(ValidationUtils.isValidIndianMobile("9876543210"));
        assertTrue(ValidationUtils.isValidIndianMobile("+91 98765 43210"));
        assertFalse(ValidationUtils.isValidIndianMobile("5876543210"));
        assertFalse(ValidationUtils.isValidIndianMobile("987654321"));

        assertTrue(ValidationUtils.isValidPhoneForCountryCode("+91", "9876543210"));
        assertFalse(ValidationUtils.isValidPhoneForCountryCode("+91", "1234567890"));
        assertTrue(ValidationUtils.isValidPhoneForCountryCode("+1", "4155552671"));

        assertEquals("+919876543210", ValidationUtils.formatE164("+91", "98765 43210"));
        assertEquals("+919876543210", ValidationUtils.formatE164("+91", "919876543210"));
    }

    @Test
    public void validatesSixDigitOtpCodes() {
        assertTrue(ValidationUtils.isValidOtpCode("123456"));
        assertFalse(ValidationUtils.isValidOtpCode("1234"));
        assertFalse(ValidationUtils.isValidOtpCode("12ab56"));
        assertFalse(ValidationUtils.isValidOtpCode(null));
    }
}
