package com.example.minor_project1.dtos;

import com.example.minor_project1.models.Author;
import com.example.minor_project1.models.Book;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class CreateBookRequest {

    @NotBlank(message = "Book name is required")
    private String name;

    @NotBlank(message = "Genre is required")
    private String genre;

    private Boolean isAvailable;

    @NotBlank(message = "Author name is required")
    private String authorName;

    @Email(message = "Valid author email is required")
    private String authorEmail;

    private String authorCountry;

    public Book convertToBook() {
        String cleanGenre = this.genre != null && !this.genre.trim().isEmpty()
                ? this.genre.trim().toUpperCase().replace(' ', '_')
                : "GENERAL";

        String cleanEmail = (this.authorEmail != null && !this.authorEmail.trim().isEmpty())
                ? this.authorEmail.trim()
                : null;

        return Book.builder()
                .name(this.name != null ? this.name.trim() : "")
                .genre(cleanGenre)
                .isAvailable(this.isAvailable == null ? true : this.isAvailable)
                .issueCount(0L)
                .author(
                        Author.builder()
                                .name(this.authorName != null ? this.authorName.trim() : "")
                                .email(cleanEmail)
                                .country(this.authorCountry != null ? this.authorCountry.trim() : "")
                                .build()
                )
                .build();
    }
}
