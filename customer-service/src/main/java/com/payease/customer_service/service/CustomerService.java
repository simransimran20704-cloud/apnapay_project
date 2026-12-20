package com.payease.customer_service.service;

import com.payease.customer_service.dto.CustomerRequest;
import com.payease.customer_service.dto.CustomerResponse;
import com.payease.customer_service.entity.Customer;
import com.payease.customer_service.repository.CustomerRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

@Service
public class CustomerService {

    @Autowired
    private CustomerRepository customerRepository;

    public CustomerResponse registerCustomer(CustomerRequest request) {
        String name = request.getName() == null ? "" : request.getName().trim();
        String mobile = request.getMobile() == null ? "" : request.getMobile().trim();
        String email = request.getEmail() == null ? "" : request.getEmail().trim().toLowerCase();

        if (name.isEmpty()) {
            throw new IllegalArgumentException("Full name is required.");
        }
        if (!mobile.matches("^[6-9]\\d{9}$")) {
            throw new IllegalArgumentException("Please enter a valid 10-digit Indian mobile number.");
        }
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new IllegalArgumentException("Please enter a valid email address.");
        }

        if (customerRepository.existsByMobile(mobile)) {
            throw new IllegalStateException("This mobile number is already registered.");
        }
        if (customerRepository.existsByEmailIgnoreCase(email)) {
            throw new IllegalStateException("This email address is already registered.");
        }

        Customer customer = new Customer();
        customer.setId("CUST-" + UUID.randomUUID().toString().substring(0, 8));
        customer.setName(name);
        customer.setMobile(mobile);
        customer.setEmail(email);
        customer.setStatus(Customer.Status.ACTIVE);

        customerRepository.save(customer);
        return toResponse(customer);
    }

    public CustomerResponse getProfile(String mobileOrEmail) {
        String identifier = mobileOrEmail == null ? "" : mobileOrEmail.trim();
        Optional<Customer> existing = identifier.contains("@")
                ? customerRepository.findByEmailIgnoreCase(identifier)
                        .or(() -> customerRepository.findByMobile(identifier))
                : customerRepository.findByMobile(identifier);

        Customer customer = existing.orElseGet(() -> {
            Customer newCust = new Customer();
            if (identifier.contains("@")) {
                String cleanEmail = identifier.toLowerCase();
                newCust.setId("CUST-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
                newCust.setName(deriveNameFromEmail(cleanEmail));
                newCust.setMobile(cleanEmail);
                newCust.setEmail(cleanEmail);
            } else {
                String custId = "CUST-" + (identifier.length() >= 6 ? identifier.substring(identifier.length() - 6) : "USER");
                newCust.setId(custId);
                newCust.setName("ApnyPay Member");
                newCust.setMobile(identifier);
                newCust.setEmail(identifier + "@apnypay.com");
            }
            newCust.setStatus(Customer.Status.ACTIVE);
            return customerRepository.save(newCust);
        });

        if (customer.getStatus() == Customer.Status.BLOCKED) {
            throw new AccessDeniedException("Customer profile is blocked.");
        }
        return toResponse(customer);
    }

    public CustomerResponse syncGoogleCustomer(String rawEmail, String rawName, String rawMobile) {
        if (rawEmail == null || rawEmail.isBlank()) {
            throw new IllegalArgumentException("Email is required.");
        }
        String cleanEmail = rawEmail.trim().toLowerCase();
        String cleanMobile = (rawMobile != null && !rawMobile.isBlank()) ? rawMobile.trim() : null;
        String cleanName = (rawName != null && !rawName.isBlank()) ? rawName.trim() : deriveNameFromEmail(cleanEmail);

        Customer customer = customerRepository.findByEmailIgnoreCase(cleanEmail)
                .or(() -> cleanMobile != null ? customerRepository.findByMobile(cleanMobile) : Optional.empty())
                .orElseGet(() -> {
                    Customer created = new Customer();
                    created.setId("CUST-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
                    created.setMobile(cleanMobile != null ? cleanMobile : cleanEmail);
                    created.setEmail(cleanEmail);
                    created.setName(cleanName);
                    created.setStatus(Customer.Status.ACTIVE);
                    return created;
                });

        if (customer.getEmail() == null || customer.getEmail().isBlank()) {
            customer.setEmail(cleanEmail);
        }
        if (customer.getName() == null || customer.getName().isBlank()
                || "ApnyPay Member".equalsIgnoreCase(customer.getName())
                || "PayEase Member".equalsIgnoreCase(customer.getName())) {
            customer.setName(cleanName);
        }
        if (cleanMobile != null && (customer.getMobile() == null || customer.getMobile().contains("@"))) {
            if (!customerRepository.existsByMobile(cleanMobile)) {
                customer.setMobile(cleanMobile);
            }
        }
        if (customer.getStatus() == Customer.Status.PENDING) {
            customer.setStatus(Customer.Status.ACTIVE);
        }
        return toResponse(customerRepository.save(customer));
    }

    private String deriveNameFromEmail(String email) {
        int at = email.indexOf('@');
        if (at <= 0) return "ApnyPay Member";
        String local = email.substring(0, at).replaceAll("[._-]+", " ").trim();
        if (local.isEmpty()) return "ApnyPay Member";
        return Character.toUpperCase(local.charAt(0)) + local.substring(1);
    }

    public CustomerResponse getProfileByEmail(String email) {
        Customer customer = customerRepository.findByEmailIgnoreCase(email.trim())
                .orElseThrow(() -> new NoSuchElementException("No account found with this email address."));
        return toResponse(customer);
    }

    public CustomerResponse setBlockedStatus(String mobile, boolean blocked) {
        Customer customer = customerRepository.findByMobile(mobile)
                .orElseThrow(() -> new NoSuchElementException("Customer not found."));
        customer.setStatus(blocked ? Customer.Status.BLOCKED : Customer.Status.ACTIVE);
        return toResponse(customerRepository.save(customer));
    }

    private CustomerResponse toResponse(Customer customer) {
        CustomerResponse response = new CustomerResponse();
        response.setCustomerId(customer.getId());
        response.setName(customer.getName());
        response.setMobile(customer.getMobile());
        response.setEmail(customer.getEmail());
        response.setStatus(customer.getStatus().name());
        response.setCreatedAt(customer.getCreatedAt());
        return response;
    }
}
