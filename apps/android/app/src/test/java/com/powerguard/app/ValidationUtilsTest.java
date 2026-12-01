package com.powerguard.app;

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
}
