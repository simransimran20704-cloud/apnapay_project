package com.payease.customer_service;

import com.payease.customer_service.entity.Customer;
import com.payease.customer_service.repository.CustomerRepository;
import jakarta.servlet.Filter;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class CustomerSecurityTests {

    @Autowired private WebApplicationContext context;
    @Autowired private Filter springSecurityFilterChain;
    @Autowired private CustomerRepository customerRepository;

    @Value("${jwt.secret}")
    private String jwtSecret;

    @Value("${internal.service.key}")
    private String internalKey;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(springSecurityFilterChain)
                .build();
        customerRepository.deleteAll();

        Customer c = new Customer();
        c.setId("CUST-112233");
        c.setName("Alice");
        c.setMobile("9876543210");
        c.setEmail("alice@example.com");
        c.setStatus(Customer.Status.ACTIVE);
        customerRepository.save(c);
    }

    @Test
    void enforcesOwnershipAndProtectsInternalByEmailEnumeration() throws Exception {
        // Unauthenticated /customer/profile -> 401
        mockMvc.perform(get("/customer/profile"))
                .andExpect(status().isUnauthorized());

        String userToken = signJwt("9876543210", "USER");

        // Owner profile succeeds
        mockMvc.perform(get("/customer/profile")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mobile").value("9876543210"));

        // Spoofing another customer's X-Customer-Id -> 403 Forbidden
        mockMvc.perform(get("/customer/profile")
                        .header("Authorization", "Bearer " + userToken)
                        .header("X-Customer-Id", "9123456789"))
                .andExpect(status().isForbidden());

        // Public /customer/by-email blocked without internal key or admin role
        mockMvc.perform(get("/customer/by-email").param("email", "alice@example.com"))
                .andExpect(status().isForbidden());

        // Valid X-Internal-Service-Key allowed
        mockMvc.perform(get("/customer/by-email")
                        .header("X-Internal-Service-Key", internalKey)
                        .param("email", "alice@example.com"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Alice"));
    }

    @Test
    void duplicateRegistrationReturnsConflictAndEmailHeaderIsCaseInsensitive() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/customer/register")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Dup Alice\",\"mobile\":\"9876543210\",\"email\":\"other@example.com\"}"))
                .andExpect(status().isConflict());

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/customer/register")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Dup Email\",\"mobile\":\"9998887776\",\"email\":\"ALICE@example.com\"}"))
                .andExpect(status().isConflict());

        // Email JWT subject with mixed-case X-Customer-Id must succeed
        String emailToken = signJwt("alice@example.com", "USER");
        mockMvc.perform(get("/customer/profile")
                        .header("Authorization", "Bearer " + emailToken)
                        .header("X-Customer-Id", "Alice@Example.com"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("alice@example.com"));
    }

    private String signJwt(String subject, String role) {
        SecretKey key = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
                .subject(subject)
                .claim("role", role)
                .claim("scope", "ACCESS")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 600_000))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }
}
