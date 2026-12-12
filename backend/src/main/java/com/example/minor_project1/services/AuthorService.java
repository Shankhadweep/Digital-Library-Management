package com.example.minor_project1.services;

import com.example.minor_project1.models.Author;
import com.example.minor_project1.repositories.AuthorRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class AuthorService {

    @Autowired
    AuthorRepository authorRepository;

    /**
     * Resolves an existing author only when both name and optional email match,
     * ensuring different authors sharing an email never overwrite each other's name.
     */
    public Author getOrCreate(Author author) {
        String cleanName = author.getName() != null ? author.getName().trim() : "";
        String cleanEmail = (author.getEmail() != null && !author.getEmail().trim().isEmpty())
                ? author.getEmail().trim()
                : null;

        author.setName(cleanName);
        author.setEmail(cleanEmail);

        Author authorFromDB = (cleanEmail != null)
                ? this.authorRepository.findFirstByNameIgnoreCaseAndEmailIgnoreCase(cleanName, cleanEmail)
                : this.authorRepository.findFirstByNameIgnoreCaseAndEmailIsNull(cleanName);

        if (authorFromDB == null) {
            return this.authorRepository.save(author);
        }

        return authorFromDB;
    }
}
