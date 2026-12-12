package com.example.minor_project1.configs;


import com.example.minor_project1.services.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.builders.AuthenticationManagerBuilder;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConf {

    @Autowired
    UserService userService;
    private static Logger logger = LoggerFactory.getLogger(SecurityConf.class);

    @Bean
    public AuthenticationManager authenticationManagerBean(HttpSecurity http) throws Exception {

        logger.info("Inside authentication manager bean....");

        AuthenticationManagerBuilder authenticationManagerBuilder = http.getSharedObject(AuthenticationManagerBuilder.class);
        authenticationManagerBuilder
                .userDetailsService(userService)
                .passwordEncoder(getPE());
        return authenticationManagerBuilder.build();
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception{

        return http
                .csrf(csrf -> csrf.disable()) // Disable CSRF for testing REST APIs (comment out this line when not needed)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .authorizeHttpRequests(
                        (auth) -> auth
                                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                                .requestMatchers("/error", "/error/**").permitAll()
                                .requestMatchers(HttpMethod.GET, "/auth/me").authenticated()
                                .requestMatchers(HttpMethod.GET, "/students/departments").permitAll()
                                .requestMatchers(HttpMethod.POST, "/students", "/students/**").permitAll()     // Anyone can create a student
                                .requestMatchers(HttpMethod.GET, "/students/all").hasAuthority("ADMIN")        // Student directory is Admin-only
                                .requestMatchers(HttpMethod.GET, "/students/details", "/students/details/**").hasAuthority("STUDENT")  // Student can see their own details
                                .requestMatchers(HttpMethod.GET, "/students", "/students/**").hasAnyAuthority("STUDENT", "ADMIN") // Ownership checked in controller
                                .requestMatchers("/students", "/students/**").hasAuthority("STUDENT")
                                .requestMatchers(HttpMethod.GET, "/books", "/books/**").permitAll()  // Both authenticated users and visitors can browse books and switch categories
                                .requestMatchers(HttpMethod.DELETE, "/books", "/books/**").hasAuthority("ADMIN") // Strictly only Admin can delete books
                                .requestMatchers("/books", "/books/**").hasAuthority("ADMIN")   // Only admin can add, update, delete books
                                .requestMatchers(HttpMethod.GET, "/transactions/all", "/transactions/all/**").hasAuthority("ADMIN")  // Admin can see all transactions
                                .requestMatchers(HttpMethod.POST, "/transactions/issue", "/transactions/issue/**", "/transactions/issue-next-available").hasAnyAuthority("STUDENT", "ADMIN")  // Both student and admin can issue books (student strictly for themselves)
                                .requestMatchers(HttpMethod.POST, "/transactions/return", "/transactions/return/**").hasAnyAuthority("STUDENT", "ADMIN")  // Both student and admin can return books
                                .requestMatchers("/transactions", "/transactions/**").hasAnyAuthority("STUDENT", "ADMIN")
                                .requestMatchers(HttpMethod.GET, "/borrow-requests/stream").permitAll()
                                .requestMatchers(HttpMethod.POST, "/borrow-requests/*/approve", "/borrow-requests/*/reject").hasAuthority("ADMIN")
                                .requestMatchers("/borrow-requests", "/borrow-requests/**").hasAnyAuthority("STUDENT", "ADMIN")
                                .requestMatchers(HttpMethod.POST, "/admin", "/admin/**").hasAuthority("ADMIN")
                                .anyRequest().authenticated()
                )
                .httpBasic(httpBasic -> httpBasic.authenticationEntryPoint((request, response, authException) -> {
                    // Suppress WWW-Authenticate header to prevent native browser modal popups in SPA
                    response.setStatus(jakarta.servlet.http.HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType("application/json");
                    response.getWriter().write("{\"error\":\"Unauthorized\",\"message\":\"" + authException.getMessage() + "\"}");
                }))
                .build();
    }

    @Bean
    public org.springframework.web.cors.CorsConfigurationSource corsConfigurationSource() {
        org.springframework.web.cors.CorsConfiguration configuration = new org.springframework.web.cors.CorsConfiguration();
        configuration.setAllowedOriginPatterns(java.util.List.of("*"));
        configuration.setAllowedMethods(java.util.List.of("GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD"));
        configuration.setAllowedHeaders(java.util.List.of("*"));
        configuration.setAllowCredentials(true);
        org.springframework.web.cors.UrlBasedCorsConfigurationSource source = new org.springframework.web.cors.UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }


    @Bean
    PasswordEncoder getPE(){
        logger.info("Inside password encoder bean....");
        return new BCryptPasswordEncoder();
    }

}
